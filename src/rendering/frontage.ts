import { facilities } from '../../shared/curbs'
import { forecourts } from '../../shared/forecourts'
import { ground, offset, random, type Pose } from '../../shared/roads'
import { Batch, pt, type Point } from './geometry'
import { cornerPier, sideShop, terraceRail, roofPlant } from './scenery/cityElevations'
import { marketCrown } from './scenery/streetLandmarks'
import { Print } from './prints'
import { fascia, sign } from './cityAtlas'
import { deepShop, shopPodium } from './scenery/architecturalOpenings'
import { streetMassing } from './scenery/facadeVolumes'
import { marketFacadeModel, marketAwning } from './scenery/marketFacadeModel'

const ink = 0x192338,
  metal = 0x475777
const tint = [0xed628d, 0xffb83d, 0x7cdfb0, 0x46c7bf]
const shops = [1, 4, 5, 6, 8, Print.Bakery, 10, 12, 13, 14, 30, 31, 32, 33]
export const streetColors = [0xf964a1, 0xffb454, 0x69eda6, 0x44ddc5]

// Local +Z points into the property. With one batch per block, shallow fixtures
// can use a single outward-facing quad instead of the six faces of a box.
export class Front {
  y: number
  constructor(
    public b: Batch,
    public p: Pose,
    height?: number,
  ) {
    this.y = height ?? ground(p.x, p.z)
  }
  at(x: number, h: number, z: number) {
    return pt(this.p, this.y + h, x, z)
  }
  box(x: number, h: number, z: number, w: number, l: number, d: number, c: number, k = 0, solid = false) {
    this.b.box(this.at(x, h, z), w, l, d, c, k, this.p.yaw, solid)
  }
  panel(x: number, h: number, z: number, w: number, l: number, c: number, k = 0) {
    this.b.quad(
      this.at(x - w * 0.5, h - l * 0.5, z),
      this.at(x + w * 0.5, h - l * 0.5, z),
      this.at(x + w * 0.5, h + l * 0.5, z),
      this.at(x - w * 0.5, h + l * 0.5, z),
      c,
      k,
      w,
      l,
    )
  }
  label(x: number, h: number, z: number, w: number, l: number, id: number, kind = 3, paint = 0xffffff) {
    sign(this.b, offset(this.p, x, z), this.y + h, w, id, l, kind, paint)
  }
  blade(x: number, h: number, z: number, w: number, l: number, id: number) {
    const face = { ...offset(this.p, x, z), yaw: this.p.yaw + Math.PI / 2 }
    this.box(x, h, z, 0.23, l + 0.13, w + 0.15, ink)
    for (const side of [-1, 1]) {
      const centre = offset(face, 0, side * 0.136)
      if (side === 1) centre.yaw += Math.PI
      sign(this.b, centre, this.y + h, w, id, l)
    }
  }
  tree(x: number, z: number, height: number, id: number, yaw: number) {
    const p = offset(this.p, x, z),
      y = ground(p.x, p.z)
    const w = height * (id < 2 ? 0.57 : 1.02)
    for (let i = 0; i < 2; i++)
      sign(this.b, { ...p, yaw: yaw + (i * Math.PI) / 2 }, y + height * 0.475, w, 52 + id, height, 9)
  }
}

// A continuous recessed window includes a tinted pane, inner shop, frames, and
// illuminated transom. Vary lit and closed premises independently of the upper floors.
export function counter(a: Front, w: number, variant: number, light: number, closed: boolean, deep = false) {
  if (deep && !closed) {
    deepShop(a, w, variant, light)
    return
  }
  const h = 3.36
  a.panel(0, 2.26, 0.16, w, 4.4, ink)
  if (closed) {
    a.panel(0, 2.1, 0.12, w, h, 0x687991, 12)
    for (const side of [-1, 1]) a.panel(side * (w * 0.5 - 0.18), 2, 0.09, 0.1, 3.2, light, 2)
  } else {
    a.label(0, 2.1, 0.1, w, h, 36 + variant, 8)
    const n = Math.max(3, Math.round(w / 2.22))
    for (let i = 1; i < n; i++) a.panel(w * (i / n - 0.5), 2.1, 0.025, 0.082, h, ink)
    a.panel(0, 3.19, 0.02, w, 0.095, ink)
    a.panel(0, 3.79, 0.02, w, 0.065, 0xe6d0aa, 2)
    a.panel(0, 0.58, 0.015, w, 0.21, ink)
    const x = w * ((Math.floor(n / 2) + 0.5) / n - 0.5)
    a.panel(x, 1.87, 0.015, 0.05, 2.56, ink)
    for (const side of [-1, 1]) a.panel(x + side * 0.115, 1.38, -0.005, 0.036, 0.68, 0xb9ccdf)
    a.panel(x, 2.63, -0.01, 0.52, 0.226, light, 2)
  }
  for (const s of [-1, 1]) a.box(s * (w / 2 + 0.14), 2.36, 0, 0.33, 4.81, 0.59, metal)
}

// Cut back the two front corners of each glass tower. The silhouette, roof
// and lit floor rhythm are resident on all presets, including in the mirror.
export function towerShell(
  a: Front,
  w: number,
  h: number,
  d: number,
  shade: number,
  variant: number,
  glazed: boolean,
  openGround = false,
) {
  shopPodium(a, w, d, -3, 7, shade, 23)
  streetMassing(a, w, d, 6.99, h + (openGround ? 0.425 : 0.31), shade, variant, glazed)
}

// Replace the generic rooftop plant box, rather than layering a new mesh on
// every block. All three street families spend at most its six quads and stay
// away from the HVAC/side rails at the edge of the occupied roof.
export function roofFamily(a: Front, w: number, h: number, d: number, ri: number, index: number) {
  const home = [5, 9, 13].includes(ri),
    market = ri === 6 || ri === 11
  const group = (Math.floor(index / 3) + ri) % 3
  if (group === 0) {
    const z = d * 0.5 + 0.32
    a.box(0, h + 1.43, z, w * 0.5, 2.7, d * 0.47, 0x263143, 11)
    roofPlant(a, -w * 0.08, h + 2.77, z, w * 0.164, index)
    a.box(0, h + 2.81, z, w * 0.512, 0.18, d * 0.49, 0x485365, 88)
    return
  }
  const cx = group === 2 ? -w * 0.025 : 0,
    cz = d * 0.5 + 0.32
  const wide = w * (home ? 0.245 : 0.225),
    deep = d * (market ? 0.235 : 0.22)
  const eaves = [
    [cx - wide, cz - deep],
    [cx + wide, cz - deep],
    [cx + wide, cz + deep],
    [cx - wide, cz + deep],
  ]
  const point = (i: number, cap: boolean) => {
    const [x, z] = eaves[i]
    if (!cap) return a.at(x, h + 0.42, z)
    // Garden and arts streets: hipped slate or copper mansard. The market
    // roof has one sloping clerestory; offices get a broad stepped lantern.
    const xScale = home ? 0.67 : market ? 0.95 : 0.83
    const zScale = home ? (group === 1 ? 0.13 : 0.49) : market ? 0.8 : 0.72
    const lift = home ? (group === 1 ? 4.3 : 3.4) : market ? (i < 2 ? 1.24 : 4.02) : 3.17
    return a.at(cx + (x - cx) * xScale, h + lift, cz + (z - cz) * zScale)
  }
  const top = home ? (group === 1 ? 0x46545a : 0x50685c) : market ? 0x756158 : 0x515d69
  for (let j = 0; j < 4; j++) {
    const k = (j + 1) % 4
    a.b.quad(
      point(j, false),
      point(k, false),
      point(k, true),
      point(j, true),
      j === 2 && market ? 0x907866 : top,
      j === 2 && market ? 22 : 0,
    )
  }
  a.b.quad(point(0, true), point(1, true), point(2, true), point(3, true), top)
}

export function frontage(
  b: Batch,
  p: Pose,
  w: number,
  h: number,
  d: number,
  ri: number,
  area: number,
  seed: number,
  index: number,
) {
  const home = ri === 5 || ri === 9 || ri === 13,
    market = ri === 6 || ri === 11
  const pick = random(seed)
  const col = tint[area]
  const pool = market
    ? [Print.Bazaar, 32, Print.Bakery, 4, 30, 8, 31, Print.Botanic, 30, 32, 4]
    : area === 1
      ? [13, 14, 5, 33, 4, 11, 8, 1, 10]
      : shops
  const ad = pool[(index * 5 + ri * 2) % pool.length]
  const store = offset(p, 0, -d * 0.5 - 0.31)
  const a = new Front(b, store)
  const height = Math.max(10, h)
  const shade = (
    home || market
      ? [0x713d32, 0x694b46, 0x815e47, 0x63504d]
      : area === 0
        ? [0x542d46, 0x45344f, 0x253741, 0x643546]
        : [0x604334, 0x715750, 0x844938, 0x514849]
  )[Math.floor(pick() * 4)]
  const tower = !home && !market && height >= 35
  if (tower) towerShell(a, w, height, d, shade, index, false, true)
  else if (market) {
    shopPodium(a, w, d, -3.4, 4.9, shade, 23)
    marketFacadeModel(a, w, height, d, shade, index, ri)
  } else {
    shopPodium(a, w, d, -3.4, 6.85, shade, home ? 23 : 15)
    streetMassing(a, w, d, 6.84, height + 0.425, shade, index + ri * 7, !home, home)
  }
  roofFamily(a, w, height, d, ri, index)
  sideShop(a, w, d, index, home)
  if (h > 54) {
    a.box(w * 0.19, h + 5, d * 0.5, 0.32, 10, 0.32, metal)
    a.box(w * 0.19, h + 10.1, d * 0.5, 0.5, 0.53, 0.5, 0xff2439, 2)
    a.box(0, h + 0.75, d * 0.5 + 0.31, w * 0.51, 0.17, d * 0.48, col, 2)
  }
  for (const s of [-1, 1]) {
    a.box(s * (w * 0.5 - 0.29), 3.48, 0.38, 0.62, 7.06, 0.87, shade)
    if (!market) cornerPier(a, s * (w * 0.5 - 0.29), index, home)
    // Consume the previous decoration seed to preserve all shop identities.
    if (!home) pick()
  }
  if (home) {
    for (let k = 0; k < Math.min(5, Math.floor((h - 6) / 3.5)); k++)
      for (const s of [-1, 1]) {
        const family = (ri + Math.floor(index / 3)) % 3
        // Keep the old outer nose, vary the living-space type on each street.
        // Old gardens have timber boxes, courier flats have retracting glass
        // loggias and quiet brick terraces retain open metal balustrades.
        const width = w * (family === 0 ? 0.3 : family === 1 ? (k % 2 ? 0.19 : 0.31) : 0.245)
        const cx = w * (0.28 + (family === 1 && k % 2 ? 0.065 : 0)) * s
        const timber = family === 0
        a.box(cx, 6.3 + k * 3.5, 0.06, width, 0.31, 2.4, timber ? 0x7f705d : 0x485067)
        terraceRail(a, cx, 6.3 + k * 3.5, -1.16, width, index + k * 7 + s + 2, family === 1)
      }
    a.tree(
      (pick() > 0.5 ? -1 : 1) * (w * 0.5 - 3.8),
      -1.82,
      5.83 + pick() * 1.7,
      pick() > 0.52 ? 2 : 3,
      p.yaw + 0.41,
    )
  }
  const x = w * 0.24
  const light = (
    market
      ? [0xff7b35, 0xffb653, 0xe94728, 0xf5c158, 0xff6c32]
      : area === 1
        ? [0xffa951, 0xefc584, 0xe67a3a, 0xe77b64, 0xafd884]
        : [0xff9d46, 0x3cada6, 0xb857ef, 0xff4464, 0xf47ab3]
  )[Math.floor(pick() * 5)]
  const bay = w * 0.47 - 0.5
  const windows = market
    ? [0, 1, 4, 5, 15, 9, 11]
    : home
      ? [0, 1, 4, 5, 7, 11, 13]
      : [0, 1, 2, 3, 4, 5, 7, 9, 13]
  const variant = area === 1 ? 2 + Math.floor(pick() * 4) * 4 : windows[Math.floor(pick() * windows.length)]
  counter(new Front(b, offset(store, -x), a.y), bay, variant, light, home && pick() > 0.4, true)
  counter(
    new Front(b, offset(store, x), a.y),
    bay,
    windows[(index + 1) % windows.length],
    light,
    pick() < (area === 1 ? 0.52 : market ? 0 : 0.22),
    true,
  )
  // Central pier remains separate from both shop openings and supports the
  // existing canopy. A narrow stone return reads as architecture at curb level.
  a.box(0, 2.31, 0.29, w * 0.01 + 0.47, 4.52, 0.66, 0x777265, 15)
  a.box(0, 0.31, 0.09, w * 0.01 + 0.61, 0.32, 0.86, 0x565850, 15)
  a.box(0, 4.12, -0.35, w + 0.15, 0.42, 2.1, ink)
  a.panel(0, 4.09, -1.43, w, 0.083, light, 2)
  if (market) {
    if (ri === 6 && index === 9) marketCrown(a, w)
    if (index % 3 === 0) a.blade(x, 5.97, -2.49, 1.78, 4.29, Print.Noodles)
    marketAwning(a, w, index)
    // Each bay is either a produce stall or a small food counter.
    for (const s of [-1, 1]) {
      const centre = x * s,
        cooked = (index + (s === 1 ? 1 : 0)) % 3 === 1
      for (const j of [-1, 1]) {
        a.box(centre + j * 3.34, 1.58, -2.99, 0.096, 3.07, 0.092, ink)
        a.box(centre + j * 3.12, 1.61, -0.88, 0.077, 3.16, 0.086, ink)
      }
      if (cooked) {
        a.box(centre, 0.65, -2.1, 5.86, 1.13, 1.12, 0x762f26, 12, true)
        a.box(centre, 1.27, -2.1, 6.19, 0.128, 1.27, 0xab7344)
        for (let j = -1; j <= 1; j++) {
          a.box(centre + j * 1.82, 0.74, -3.58, 0.115, 1.11, 0.115, 0x454354)
          a.box(centre + j * 1.82, 1.21, -3.58, 0.62, 0.114, 0.63, 0xad3529)
          a.box(centre + j * 1.82, 1.43, -2.27, 0.231, 0.189, 0.16, 0xecd1a4)
        }
        a.label(centre, 2.41, -2.03, 3.44, 0.762, 32)
      } else {
        a.box(centre, 0.668, -2.16, 5.63, 0.96, 1.58, 0x563227, 0, true)
        a.label(centre, 0.865, -2.98, 5.61, 1.06, 51, 8)
        for (let j = 0; j < 6; j++) {
          const u = centre - 2.32 + j * 0.933
          a.box(
            u,
            1.21,
            -2.21,
            0.921,
            0.261,
            1.38,
            [0xaf3026, 0xe9862a, 0x779834, 0x9f2448, 0xf5a33f, 0x478b53][j],
          )
          a.panel(u, 1.33, -3, 0.846, 0.059, 0xd4a56e)
        }
        for (const dx of [-2.75, 0, 2.75]) a.box(centre + dx, 0.694, -3, 0.125, 1.213, 0.118, 0xc8915a)
      }
      for (let j = -1; j <= 1; j++) {
        a.panel(centre + j * 2.04, 2.99, -3.27, 1.46, 0.062, 0xffaf4b, 2)
        a.box(centre + j * 2.04, 2.91, -2.63, 0.71, 0.17, 0.24, 0xf4ae59, 2)
      }
    }
  }
  const boardW = home ? 7.7 : market ? 8.2 : Math.min(w * 0.69, 12.21)
  const boardH = home ? 1.64 : market ? 1.8 : 2.4
  const shift = home ? 0 : (pick() - 0.5) * 2
  a.box(shift, 4.35 + boardH * 0.5, 0.04, boardW + 0.37, boardH + 0.27, 0.63, ink)
  const cy = 4.35 + boardH * 0.5
  a.label(shift, cy, -0.3, boardW, boardH, ad)
  // Projecting brushed metal returns, inset illuminated end caps and a drip edge.
  for (const s of [-1, 1]) {
    const y = cy + s * (boardH * 0.5 + 0.071)
    const x = shift + s * (boardW * 0.5 + 0.083)
    a.panel(shift, y, -0.354, boardW + 0.31, 0.105, home ? 0x987352 : 0x576375, 88)
    a.b.quad(
      a.at(shift - boardW * 0.5 - 0.16, y, -0.354),
      a.at(shift + boardW * 0.5 + 0.16, y, -0.354),
      a.at(shift + boardW * 0.5 + 0.16, y, -0.261),
      a.at(shift - boardW * 0.5 - 0.16, y, -0.261),
      metal,
      88,
    )
    a.panel(x, cy, -0.309, 0.061, boardH * 0.69, light, 2)
  }
  if (!home && index % 4 === 1) {
    const bx = pick() > 0.5 ? w * 0.42 : -w * 0.42
    a.box(bx, 7.3, -1.8, 0.185, 0.19, 4.4, metal)
    a.blade(bx, 6.51, -2.38, 3.75, 1.27, [12, 31, 4, 6, 32][Math.floor(index / 4) % 5])
  }
  a.box(0, 0.12, -0.34, w + 0.02, 0.33, 1.15, 0x556071)
}

export function service(b: Batch, p: Pose, id: number) {
  const { shop } = facilities[id]
  const { samples, y, edgeZ, end } = forecourts[id]
  const a = new Front(b, p, y)
  const col = shop ? 0x668ce8 : 0xff8829
  a.box(0, -1.84, 1.49, 23, 4, 21.62, 0x3d5160)
  const point = (t: Pose & { y: number }): Point => [t.x, t.y, t.z]
  for (let j = 1; j < samples.length; j++) {
    const u = samples[j - 1],
      v = samples[j]
    b.quad(point(u.lip), point(v.lip), point(v.deck), point(u.deck), 0x657384, 10, 2, 6)
    if (j === 1 || j === samples.length - 1) {
      const { lip, deck } = j === 1 ? u : v
      b.quad(point(lip), point(deck), [deck.x, deck.y - 4, deck.z], [lip.x, lip.y - 4, lip.z], 0x394452)
    }
  }
  // Visible sides of the pad follow the same edges as the continuous
  // barrier. Keep both sightlines into the driveway clear.
  for (const d of [-1, 1]) {
    const x = d * 11.48
    a.box(x, 0.49, (edgeZ + end) / 2, 0.155, 0.68, end - edgeZ, 0x61707b)
    a.box(x, 0.853, (edgeZ + end) / 2, 0.172, 0.05, end - edgeZ, 0xabb8c0, 88)
    for (let j = 0; j < 4; j++) a.box(x, 0.895, edgeZ + 0.18 + j * 3.63, 0.18, 0.048, 0.38, 0xffb04a, 2)
  }
  a.box(0, 2.42, 7, 22, 4.66, 9, 0x435067, 12)
  a.box(0, 4.77, 7, 22.3, 0.55, 9.41, 0x21324a)
  a.box(0, 5.07, 7, 22.4, 0.097, 9.55, col, 2)
  for (let j = -1; j <= 1; j++) {
    const x = j * 6.78
    if (shop) {
      a.panel(x, 2.22, 2.47, 6.27, 3.98, ink)
      a.label(x, 2.08, 2.42, 5.97, 3.61, 38 + 4 * ((j + id + 1) % 4), 8)
      a.panel(x, 3.84, 2.39, 6, 0.67, 0x8d96a9, 12)
      a.box(x, 4.37, 2.01, 4.4, 0.094, 0.39, 0xffd989, 2)
      for (const s of [-1, 1]) {
        a.box(x + s * 3.17, 2.22, 2.38, 0.22, 4.46, 0.59, ink)
        a.panel(x + s * 3.17, 1.25, 2.04, 0.125, 1.67, 0xffc664, 2)
        a.box(x + s * 2.93, 0.18, -3.5, 0.15, 0.024, 11.44, 0xe8bd65)
        for (let i = 0; i < 4; i++)
          a.box(x + s * 1.99, 0.32 + i * 0.32, 1, 0.88, 0.28, 0.76, 0x131926, 0, i === 1)
      }
    } else {
      counter(new Front(b, offset(p, x, 2.19), a.y), 6.43, 1 + 4 * ((j + id + 1) % 4), col, false)
      a.box(x, 2.59, -6, 0.58, 5.24, 0.59, 0xb7c1cc)
      a.box(x, 2.76, -6, 0.614, 0.51, 0.62, col, 2)
      a.box(x, 0.24, -6, 4.89, 0.25, 1.88, metal, 0, true)
      for (const side of [-1, 1]) {
        const u = x + side * 1.29
        a.box(u, 1.39, -6, 1.13, 2.1, 0.76, ink, 0, true)
        a.panel(u, 0.841, -6.395, 0.99, 0.91, 0xd57837)
        a.panel(u, 1.91, -6.395, 0.91, 0.72, 0x9bcadb, 2)
        a.panel(u, 1.96, -6.43, 0.71, 0.11, ink)
        a.box(x + side * 2.27, 0.76, -6, 0.16, 1.01, 0.16, 0xffc462)
        b.beam(a.at(u + side * 0.56, 2, -6), a.at(u + side * 0.82, 0.68, -6), 0.058, ink)
        b.beam(a.at(u + side * 0.82, 0.68, -6), a.at(u + side * 0.37, 0.92, -6.38), 0.058, ink)
      }
      for (const z of [-9, -4]) a.box(x, 4.79, z, 5.12, 0.14, 0.56, 0xffecc5, 2)
    }
  }
  const s = shop ? 1.99 : -10.88
  if (!shop) {
    a.box(0, 5.23, -6, 21.5, 0.71, 9.55, 0x637990)
    a.box(0, 5.63, -6, 21.68, 0.16, 9.66, col, 2)
  }
  a.box(0, 5.86, s, 13.85, 2.42, 0.38, ink)
  a.label(0, 5.86, s - 0.22, 13.57, 2.15, fascia(id))
  for (const side of [-1, 1]) {
    const x = 9.94 * side
    a.box(x, 3.76, -9, 0.34, 7.38, 0.53, 0x8795a8)
    a.box(x, 3.6, -9, 0.413, 4.6, 0.66, col, 2)
    a.blade(x, 7.58, -9, 6.23, 2.17, fascia(id))
    a.box(x, 1.08, -9, 0.92, 2.4, 0.97, ink, 0, true)
    a.box(x, 1.84, -9, 0.96, 0.26, 1, col, 2)
  }
}
