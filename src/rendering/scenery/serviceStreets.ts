import type { Front } from '../frontage'
import type { CityPlot } from './urbanDetail'
import type { Bay } from './lumenRetailDesign'
import { signWriting } from './lumenRetailDesign'

const iron = 0x343d40,
  zinc = 0x75817c,
  brass = 0x96734c,
  warm = 0xffd9a1,
  cool = 0xb0d9d7

// At street speed a few coherent pieces of architecture read better than hundreds
// of tiny props. Everything uses the existing opaque district batch and materials.
export function serviceCabinet(
  a: Front,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  paint: number,
) {
  const face = z - 0.3
  a.box(x, y + 0.1, z, w, 0.2, 0.56, iron)
  a.box(x, y + 0.21 + h / 2, z, w, h, 0.6, paint)
  a.box(x, y + h + 0.24, z, w + 0.08, 0.12, 0.65, zinc)
  for (const u of [-0.25, 0.25]) {
    a.panel(x + u * w, y + h * 0.58 + 0.21, face - 0.007, w * 0.45, h * 0.91, paint)
    a.panel(x + u * w, y + h * 0.83 + 0.21, face - 0.011, w * 0.34, 0.21, iron, 12)
    a.box(x + u * w + 0.13, y + h * 0.52 + 0.21, face - 0.025, 0.05, 0.17, 0.05, zinc)
    a.panel(x + u * w - 0.06, y + h * 0.39 + 0.21, face - 0.013, 0.12, 0.1, 0xbda46c)
  }
  a.panel(x, y + h * 0.58 + 0.21, face - 0.021, 0.028, h * 0.91, iron)
}
export function serviceLamp(a: Front, x: number, h: number, z: number, color: number) {
  a.box(x, h + 0.09, z + 0.08, 0.93, 0.16, 0.44, iron, 88)
  a.box(x, h, z, 0.8, 0.055, 0.34, color, 2)
}
function bumper(a: Front, x: number, z: number) {
  a.box(x, 0.14, z, 0.36, 0.25, 0.36, iron)
  a.box(x, 0.77, z, 0.19, 1.2, 0.19, 0xb69751)
  for (const y of [0.49, 0.92]) a.box(x, y, z, 0.2, 0.2, 0.2, iron)
  a.box(x, 1.37, z, 0.2, 0.05, 0.2, iron)
}
// Real sheet profile: the hem and mounting rails are not floating flat cards.
function fabricAwning(a: Front, x: number, w: number, paint: number, striped: boolean) {
  const hi = 3.8,
    lo = 3.03,
    back = -1.36,
    front = -2.64
  const cols = striped ? 7 : 3
  for (let j = 0; j < cols; j++) {
    const u = x - w / 2 + (j / cols) * w,
      v = u + w / cols
    const c = striped && j % 2 === 1 ? 0xc5ac80 : paint
    const sag = (u + v) / 2
    a.b.quad(a.at(u, lo, front), a.at(v, lo, front), a.at(v, hi, back), a.at(u, hi, back), c)
    a.panel(sag, lo - 0.087, front, w / cols, 0.174, c)
    a.b.beam(a.at(u, hi, back), a.at(u, lo, front), 0.024, brass)
  }
  for (const d of [-1, 1]) {
    const u = x + w * d * 0.48
    a.b.beam(a.at(u, 2.7, back), a.at(u, lo, front), 0.045, iron)
  }
  a.box(x, 3.01, -2.6, w, 0.045, 0.07, brass)
  a.box(x, 3.47, -1.72, w * 0.7, 0.045, 0.17, warm, 2)
}
function utilityRiser(a: Front, x: number, y: number, z: number, finish: number, toward = 1) {
  a.b.beam(a.at(x, y + 0.4, z), a.at(x, y + 3.68, z), 0.12, finish)
  a.b.beam(a.at(x, y + 3.68, z), a.at(x + 1.37 * toward, y + 3.68, z), 0.12, finish)
  for (const h of [y + 0.8, y + 2, y + 3.44]) a.box(x, h, z + 0.12, 0.23, 0.09, 0.32, iron)
  a.box(x + 0.27 * toward, y + 1.25, z + 0.1, 0.38, 0.7, 0.27, zinc)
  a.panel(x + 0.27 * toward, y + 1.35, z - 0.041, 0.26, 0.12, iron)
}
export function sidewalkRailing(a: Front, x: number, z: number, w: number, y = 0.16, finish = iron) {
  for (let j = 0; j <= 3; j++) {
    const u = x + (j / 3 - 0.5) * w
    a.box(u, y + 0.04, z, 0.19, 0.08, 0.18, zinc)
    a.box(u, y + 0.53, z, 0.071, 0.98, 0.075, finish, 88)
  }
  for (const h of [0.27,.89,.99]) a.box(x, y + h, z, w + 0.07, 0.057, 0.055, h>.9?zinc:finish, 88)
  for(let i=0;i<3;i++){
    const u=x-w*.5+i*w/3
    for(const s of [-1,1])a.b.beam(a.at(u,y+.58+.31*s,z),a.at(u+w/3,y+.58-.31*s,z),.028,finish,88)
    a.box(u+w/6,y+.58,z,.104,.104,.084,brass,88)
  }
}
export function urbanServiceDetail(a: Front, p: CityPlot, tier: 1 | 2 | 3) {
  const seed = Math.floor(p.station / 24) + p.road * 7 + (p.side > 0 ? 2 : 0)
  const home = [5, 9, 13].includes(p.road),
    market = [6, 11].includes(p.road)
  const x = p.side * p.width * 0.245
  if (p.kind === 'parkade') {
    // The lower concrete deck is real; keep the existing openings and brace
    // geometry rather than inventing a false drivable door on a sealed facade.
    if (tier === 1) {
      for (const s of [-1, 1]) {
        serviceLamp(a, s * p.width * 0.36, 3.03, -1.04, warm)
        const u = s * (p.width * 0.245 - 0.14)
        for (let k = 0; k < 4; k++) {
          const h = 0.24 + k * 0.27
          a.b.quad(
            a.at(u - 0.22, h, -0.81),
            a.at(u + 0.22, h + 0.14, -0.81),
            a.at(u + 0.22, h + 0.26, -0.81),
            a.at(u - 0.22, h + 0.12, -0.81),
            0xc5a450,
          )
        }
      }
    }
    if (tier === 2) {
      // Payment equipment and side bollards live against a concrete column.
      serviceCabinet(a, p.side * p.width * 0.465, 0.14, -1.06, 0.73, 1.16, 0x566364)
      bumper(a, -p.side * p.width * 0.235, -1.6)
    }
    return
  }
  if (p.kind === 'bazaar' || (p.kind === 'frontage' && market)) {
    // Market canvas is already part of the shell. Enrich its back-of-house
    // edge above the awning instead of adding a duplicate street-side stall.
    if (tier === 1) {
      utilityRiser(a, -p.side * p.width * 0.475, 4.39, -0.69, 0x967353, p.side)
      a.box(p.side * p.width * 0.44, 4.28, -0.69, 1.15, 0.24, 0.45, iron)
      serviceLamp(a, p.side * p.width * 0.44, 4.12, -0.94, warm)
    }
    return
  }
  if (!['frontage', 'loft', 'studio'].includes(p.kind)) return
  if (tier === 1 && !home) {
    // Different awning from the old curved bay on the opposite side; this
    // creates a physically supported warm edge over the projecting gallery.
    fabricAwning(a, x, p.width * 0.36, [0x8d4638, 0x3f6457, 0x805d3e, 0x58666b][seed % 4], seed % 5 === 0)
  }
  if (tier === 2 && !home) {
    // Building-side meter beside the stop end of the gallery. Never duplicate
    // the cycle rack or delivery cart on the other side of the property.
    const u = p.side * p.width * 0.47
    if (seed % 3 === 0) serviceCabinet(a, u, 0.13, -0.77, 0.82, 1.34, 0x4b615b)
    else if (seed % 3 === 1) utilityRiser(a, u - p.side * 1.4, 4.4, -0.64, 0x777468)
    else serviceLamp(a, u - p.side * 0.15, 2.92, -0.96, warm)
  }
}

// Clear openings between vertical frames deliberately retain the sightline into
// the illuminated stores. The shelter has a full contemporary roof, a solid
// advertising end and framed windbreak strips, not an opaque simulated glass wall.
export function shelterEnd(a: Front, key: number) {
  const x = -2.14,
    z = -4.14
  a.box(x, 1.23, z - 0.49, 0.09, 2.45, 0.09, zinc, 88)
  a.box(x, 1.23, z + 0.52, 0.1, 2.45, 0.09, zinc, 88)
  for (const h of [0.36, 2.17]) a.box(x, h, z, 0.07, 0.065, 1.12, iron)
  a.box(x, 1.24, z, 0.11, 1.71, 0.86, 0x3a5159)
  for (const side of [-1, 1]) {
    a.b.quad(
      a.at(x + side * 0.059, 0.52, z - 0.36),
      a.at(x + side * 0.059, 0.52, z + 0.36),
      a.at(x + side * 0.059, 1.98, z + 0.36),
      a.at(x + side * 0.059, 1.98, z - 0.36),
      0x395c65,
      22,
    )
    a.b.quad(
      a.at(x + side * 0.062, 0.72, z - 0.32),
      a.at(x + side * 0.062, 1.14, z + 0.32),
      a.at(x + side * 0.062, 1.74, z + 0.32),
      a.at(x + side * 0.062, 1.3, z - 0.32),
      key % 2 ? 0x478a8a : 0x527c92,
    )
  }
  a.box(0, 2.45, z - 0.66, 4.68, 0.085, 0.07, iron)
  a.box(0, 2.4, z - 0.63, 4.36, 0.034, 0.04, cool, 2)
}
export function lumenServiceDetail(a: Front, b: Bay, tier: 1 | 2 | 3) {
  if (b.service) {
    if (tier === 1) {
      // The shutter already lives one metre inside. Outline a sturdy loading
      // portal around the open mouth, giving the recess a clear silhouette.
      const w = b.w * 0.82
      for (const side of [-1, 1]) a.box((side * w) / 2, 1.66, -0.16, 0.15, 3.27, 0.45, zinc, 88)
      a.box(0, 3.33, -0.16, w + 0.18, 0.24, 0.52, iron, 12)
      a.box(0, 3.28, -0.48, w * 0.72, 0.048, 0.16, warm, 2)
      signWriting(a, 'SERVICE', 0, 4.06, -0.035, 0.28, 0xc4bfa6)
    }
    if (tier === 2) for (const s of [-1, 1]) bumper(a, s * b.w * 0.43, -0.28)
  } else if (tier === 1 && b.slot === 0 && b.key % 3 !== 0 && !b.parcel.forecourt) {
    // Cool outline on the modern glazing, warm shop light underneath. Not a
    // noisy neon stripe across every tenant: only the first bay of selected lots.
    const x = -b.w * 0.13,
      w = b.w * 0.65
    a.box(x, 3.65, -0.31, w, 0.1, 0.52, iron)
    a.box(x, 3.63, -0.591, w * 0.92, 0.045, 0.032, cool, 2)
    for (const s of [-1, 1]) {
      a.box(x + s * w * 0.485, 2.47, -0.17, 0.052, 2.23, 0.2, zinc, 88)
      a.box(x + s * w * 0.485, 2.79, -0.286, 0.035, 1.55, 0.024, cool, 2)
    }
  }
}
